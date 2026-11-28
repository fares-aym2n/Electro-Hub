import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Repository } from 'typeorm';
import type { Cache } from 'cache-manager';

import { Product } from './entities/products.entity';
import { Review } from '../reviews/entities/reviews.entity';
import { Category } from '../categories/entities/category.entity';
import { UserService } from '../users/users.service';
import { filterObj } from '../utils/filterQuery';
import { createProductDTO } from './dto/create-product.dto';
import { updateProductDTO } from './dto/update-product.dto';

@Injectable()
export class ProductService {
  constructor(
    @InjectRepository(Product)
    private readonly productsRepository: Repository<Product>,
    @InjectRepository(Review)
    private readonly reviewRepository: Repository<Review>,
    @InjectRepository(Category)
    private readonly categoryRepository: Repository<Category>,
    private readonly userService: UserService,
    @Inject(CACHE_MANAGER)
    private readonly cacheManager: Cache,
  ) {}

  /**
   * Get all products with optional filtering and pagination
   * @returns Paginated list of products
   */
  public async getAll(
    page: number,
    name?: string,
    minPrice?: string,
    maxPrice?: string,
    category?: string,
    discount?: string,
    limit?: string | number,
  ) {
    const limitResult = limit ? Math.min(Math.max(1, Number(limit)), 50) : 10;

    const cacheKey = `products:${JSON.stringify({
      page: page || 1,
      name: name || null,
      minPrice: minPrice || null,
      maxPrice: maxPrice || null,
      category: category || null,
      discount: discount || null,
      limit: limitResult,
    })}`;

    // 1. Check cache
    const cachedProducts = await this.cacheManager.get(cacheKey);
    if (cachedProducts) {
      return cachedProducts;
    }

    // 2. Cache miss: Fetch from database
    const products = await this.productsRepository.find({
      where: filterObj(name, minPrice, maxPrice, category, discount),
      relations: { category: true },
      skip: ((page || 1) - 1) * limitResult,
      take: limitResult,
    });

    const result = { results: products.length, products };

    // 3. Save data to cache (5 minutes)
    await this.cacheManager.set(cacheKey, result, 5 * 60 * 1000);

    // 4. Return data to user
    return result;
  }

  /**
   * Get a single product by ID
   * @param id ID of the product
   * @returns Product entity
   */
  public async getOneBy(id: number): Promise<Product> {
    const cacheKey = `product:${id}`;

    // 1. Check cache
    const cachedProduct = await this.cacheManager.get<Product>(cacheKey);
    if (cachedProduct) {
      return cachedProduct;
    }

    // 2. Cache miss: Fetch from database
    const product = await this.productsRepository.findOne({
      where: { id },
      relations: { user: true, reviews: true },
    });

    if (!product) {
      throw new NotFoundException('Product is not found');
    }

    // 3. Save product to cache
    await this.cacheManager.set(cacheKey, product);

    return product;
  }

  /**
   * Create a new product
   * @param dto Data for creating the product
   * @param categorySlug Slug of the target category
   * @param userID ID of the user creating the product (Admin)
   * @returns Created product
   */
  public async createOne(
    dto: createProductDTO,
    categorySlug: string,
    userID: number,
  ): Promise<Product> {
    const user = await this.userService.getCurrentUser(userID);

    const category = await this.categoryRepository.findOne({
      where: { slug: categorySlug },
    });

    if (!category) {
      throw new NotFoundException('No category has this slug');
    }

    const product = this.productsRepository.create({
      ...dto,
      name: dto.name.toLowerCase(),
      category: { id: category.id },
      user,
    });

    return await this.productsRepository.save(product);
  }

  /**
   * Update an existing product by ID
   * @param id ID of the product
   * @param dto Data for updating the product
   * @returns Updated product
   */
  public async updateOneBy(
    id: number,
    dto: updateProductDTO,
  ): Promise<Product> {
    const product = await this.getOneBy(id);

    product.name = dto.name ?? product.name;
    product.price = dto.price ?? product.price;
    product.description = dto.description ?? product.description;

    const updatedProduct = await this.productsRepository.save(product);
    await this.cacheManager.del(`product:${id}`);

    return updatedProduct;
  }

  /**
   * Delete a product by ID
   * @param id ID of the product
   * @returns Success message
   */
  public async deleteOneBy(id: number): Promise<{ message: string }> {
    const product = await this.getOneBy(id);

    await this.productsRepository.remove(product);
    await this.cacheManager.del(`product:${id}`);

    return { message: 'Product deleted successfully' };
  }

  /**
   * Calculate average rating and total ratings count for a product
   * @param productId ID of the product
   * @returns Average rating and ratings count
   */
  public async getProductRating(
    productId: number,
  ): Promise<{ averageRating: number; ratingsCount: number }> {
    const result = await this.reviewRepository
      .createQueryBuilder('review')
      .select('AVG(review.rating)', 'averageRating')
      .addSelect('COUNT(review.id)', 'ratingsCount')
      .where('review.productId = :productId', { productId })
      .getRawOne();

    const rawAvg = Number(result?.averageRating) || 0;
    const averageRating = Math.round(rawAvg * 10) / 10;
    const ratingsCount = Number(result?.ratingsCount) || 0;

    return {
      averageRating,
      ratingsCount,
    };
  }

  /**
   * Update cached rating fields on the product entity
   * @param productId ID of the product
   * @param averageRating Calculated average rating
   * @param ratingsCount Total number of reviews
   */
  public async updateRating(
    productId: number,
    averageRating: number,
    ratingsCount: number,
  ): Promise<void> {
    await this.productsRepository.update(productId, {
      averageRating,
      ratingsCount,
    });
  }
}
